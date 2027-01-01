namespace DSP.Processors.Scalar
{
  partial class HarmonicDlg
  {
    /// <summary>
    /// Required designer variable.
    /// </summary>
    private System.ComponentModel.IContainer components = null;

    /// <summary>
    /// Clean up any resources being used.
    /// </summary>
    /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
    protected override void Dispose(bool disposing)
    {
      if (disposing && (components != null))
      {
        components.Dispose();
      }
      base.Dispose(disposing);
    }

    #region Windows Form Designer generated code

    /// <summary>
    /// Required method for Designer support - do not modify
    /// the contents of this method with the code editor.
    /// </summary>
    private void InitializeComponent()
    {
      System.Windows.Forms.Label labelLowFreq;
      System.Windows.Forms.Label labelHighFreq;
      System.Windows.Forms.Label labelHarmNo;
      this.btCancel = new System.Windows.Forms.Button();
      this.btOK = new System.Windows.Forms.Button();
      this.numLBound = new System.Windows.Forms.NumericUpDown();
      this.numRBound = new System.Windows.Forms.NumericUpDown();
      this.numHarmNo = new System.Windows.Forms.NumericUpDown();
      this.groupBox1 = new System.Windows.Forms.GroupBox();
      labelLowFreq = new System.Windows.Forms.Label();
      labelHighFreq = new System.Windows.Forms.Label();
      labelHarmNo = new System.Windows.Forms.Label();
      ((System.ComponentModel.ISupportInitialize)(this.numLBound)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.numRBound)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.numHarmNo)).BeginInit();
      this.groupBox1.SuspendLayout();
      this.SuspendLayout();
      // 
      // labelLowFreq
      // 
      labelLowFreq.AutoSize = true;
      labelLowFreq.Location = new System.Drawing.Point(23, 21);
      labelLowFreq.Name = "labelLowFreq";
      labelLowFreq.Size = new System.Drawing.Size(113, 13);
      labelLowFreq.TabIndex = 7;
      labelLowFreq.Text = "Нижн.частота среза:";
      // 
      // labelHighFreq
      // 
      labelHighFreq.AutoSize = true;
      labelHighFreq.Location = new System.Drawing.Point(27, 50);
      labelHighFreq.Name = "labelHighFreq";
      labelHighFreq.Size = new System.Drawing.Size(109, 13);
      labelHighFreq.TabIndex = 9;
      labelHighFreq.Text = "Верх.частота среза:";
      // 
      // btCancel
      // 
      this.btCancel.DialogResult = System.Windows.Forms.DialogResult.Cancel;
      this.btCancel.Location = new System.Drawing.Point(67, 124);
      this.btCancel.Name = "btCancel";
      this.btCancel.Size = new System.Drawing.Size(80, 26);
      this.btCancel.TabIndex = 3;
      this.btCancel.Text = "Отмена";
      this.btCancel.UseVisualStyleBackColor = true;
      // 
      // btOK
      // 
      this.btOK.DialogResult = System.Windows.Forms.DialogResult.OK;
      this.btOK.Location = new System.Drawing.Point(167, 124);
      this.btOK.Name = "btOK";
      this.btOK.Size = new System.Drawing.Size(80, 26);
      this.btOK.TabIndex = 2;
      this.btOK.Text = "OK";
      this.btOK.UseVisualStyleBackColor = true;
      // 
      // numLBound
      // 
      this.numLBound.Increment = new decimal(new int[] {
            5,
            0,
            0,
            0});
      this.numLBound.Location = new System.Drawing.Point(148, 19);
      this.numLBound.Maximum = new decimal(new int[] {
            1000000,
            0,
            0,
            0});
      this.numLBound.Name = "numLBound";
      this.numLBound.Size = new System.Drawing.Size(92, 20);
      this.numLBound.TabIndex = 10;
      this.numLBound.Value = new decimal(new int[] {
            10,
            0,
            0,
            0});
      // 
      // numRBound
      // 
      this.numRBound.Increment = new decimal(new int[] {
            5,
            0,
            0,
            0});
      this.numRBound.Location = new System.Drawing.Point(148, 46);
      this.numRBound.Maximum = new decimal(new int[] {
            1000000,
            0,
            0,
            0});
      this.numRBound.Name = "numRBound";
      this.numRBound.Size = new System.Drawing.Size(92, 20);
      this.numRBound.TabIndex = 11;
      this.numRBound.Value = new decimal(new int[] {
            50,
            0,
            0,
            0});
      // 
      // labelHarmNo
      // 
      labelHarmNo.AutoSize = true;
      labelHarmNo.Location = new System.Drawing.Point(41, 11);
      labelHarmNo.Name = "labelHarmNo";
      labelHarmNo.Size = new System.Drawing.Size(102, 13);
      labelHarmNo.TabIndex = 14;
      labelHarmNo.Text = "Номер гармоники:";
      // 
      // numHarmNo
      // 
      this.numHarmNo.Location = new System.Drawing.Point(201, 9);
      this.numHarmNo.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
      this.numHarmNo.Name = "numHarmNo";
      this.numHarmNo.Size = new System.Drawing.Size(46, 20);
      this.numHarmNo.TabIndex = 15;
      this.numHarmNo.Value = new decimal(new int[] {
            1,
            0,
            0,
            0});
      // 
      // groupBox1
      // 
      this.groupBox1.Controls.Add(this.numLBound);
      this.groupBox1.Controls.Add(this.numRBound);
      this.groupBox1.Controls.Add(labelHighFreq);
      this.groupBox1.Controls.Add(labelLowFreq);
      this.groupBox1.Location = new System.Drawing.Point(7, 36);
      this.groupBox1.Name = "groupBox1";
      this.groupBox1.Size = new System.Drawing.Size(252, 80);
      this.groupBox1.TabIndex = 16;
      this.groupBox1.TabStop = false;
      this.groupBox1.Text = "Зона поиска оборотной частоты";
      // 
      // HarmonicDlg
      // 
      this.AcceptButton = this.btOK;
      this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
      this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
      this.BackColor = System.Drawing.SystemColors.Info;
      this.CancelButton = this.btCancel;
      this.ClientSize = new System.Drawing.Size(264, 161);
      this.Controls.Add(this.groupBox1);
      this.Controls.Add(labelHarmNo);
      this.Controls.Add(this.numHarmNo);
      this.Controls.Add(this.btCancel);
      this.Controls.Add(this.btOK);
      this.FormBorderStyle = System.Windows.Forms.FormBorderStyle.FixedToolWindow;
      this.KeyPreview = true;
      this.Name = "HarmonicDlg";
      this.StartPosition = System.Windows.Forms.FormStartPosition.CenterParent;
      this.Text = "Значение гармоники оборотной частоты";
      this.Load += new System.EventHandler(this.CalcScalarDlg_Load);
      ((System.ComponentModel.ISupportInitialize)(this.numLBound)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.numRBound)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.numHarmNo)).EndInit();
      this.groupBox1.ResumeLayout(false);
      this.groupBox1.PerformLayout();
      this.ResumeLayout(false);
      this.PerformLayout();

    }

    #endregion

    private System.Windows.Forms.Button btCancel;
    private System.Windows.Forms.Button btOK;
    private System.Windows.Forms.NumericUpDown numLBound;
    private System.Windows.Forms.NumericUpDown numRBound;
    private System.Windows.Forms.NumericUpDown numHarmNo;
    private System.Windows.Forms.GroupBox groupBox1;
  }
}