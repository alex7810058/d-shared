namespace DSP.Processors.Scalar
{
  partial class SpinFreqDlg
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
      this.btCancel = new System.Windows.Forms.Button();
      this.btOK = new System.Windows.Forms.Button();
      this.numLBound = new System.Windows.Forms.NumericUpDown();
      this.numRBound = new System.Windows.Forms.NumericUpDown();
      labelLowFreq = new System.Windows.Forms.Label();
      labelHighFreq = new System.Windows.Forms.Label();
      ((System.ComponentModel.ISupportInitialize)(this.numLBound)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.numRBound)).BeginInit();
      this.SuspendLayout();
      // 
      // labelLowFreq
      // 
      labelLowFreq.AutoSize = true;
      labelLowFreq.Location = new System.Drawing.Point(28, 19);
      labelLowFreq.Name = "labelLowFreq";
      labelLowFreq.Size = new System.Drawing.Size(104, 13);
      labelLowFreq.TabIndex = 7;
      labelLowFreq.Text = "Левая граница, Гц:";
      // 
      // labelHighFreq
      // 
      labelHighFreq.AutoSize = true;
      labelHighFreq.Location = new System.Drawing.Point(32, 48);
      labelHighFreq.Name = "labelHighFreq";
      labelHighFreq.Size = new System.Drawing.Size(110, 13);
      labelHighFreq.TabIndex = 9;
      labelHighFreq.Text = "Правая граница, Гц:";
      // 
      // btCancel
      // 
      this.btCancel.DialogResult = System.Windows.Forms.DialogResult.Cancel;
      this.btCancel.Location = new System.Drawing.Point(67, 74);
      this.btCancel.Name = "btCancel";
      this.btCancel.Size = new System.Drawing.Size(80, 26);
      this.btCancel.TabIndex = 3;
      this.btCancel.Text = "Отмена";
      this.btCancel.UseVisualStyleBackColor = true;
      // 
      // btOK
      // 
      this.btOK.DialogResult = System.Windows.Forms.DialogResult.OK;
      this.btOK.Location = new System.Drawing.Point(167, 74);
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
      this.numLBound.Location = new System.Drawing.Point(155, 17);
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
      this.numRBound.Location = new System.Drawing.Point(155, 44);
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
      // SpinFreqDlg
      // 
      this.AcceptButton = this.btOK;
      this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
      this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
      this.BackColor = System.Drawing.SystemColors.Info;
      this.CancelButton = this.btCancel;
      this.ClientSize = new System.Drawing.Size(264, 114);
      this.Controls.Add(labelLowFreq);
      this.Controls.Add(this.numLBound);
      this.Controls.Add(labelHighFreq);
      this.Controls.Add(this.numRBound);
      this.Controls.Add(this.btCancel);
      this.Controls.Add(this.btOK);
      this.FormBorderStyle = System.Windows.Forms.FormBorderStyle.FixedToolWindow;
      this.KeyPreview = true;
      this.Name = "SpinFreqDlg";
      this.StartPosition = System.Windows.Forms.FormStartPosition.CenterParent;
      this.Text = "Расчет оборотной частоты";
      this.Load += new System.EventHandler(this.CalcScalarDlg_Load);
      ((System.ComponentModel.ISupportInitialize)(this.numLBound)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.numRBound)).EndInit();
      this.ResumeLayout(false);
      this.PerformLayout();

    }

    #endregion

    private System.Windows.Forms.Button btCancel;
    private System.Windows.Forms.Button btOK;
    private System.Windows.Forms.NumericUpDown numLBound;
    private System.Windows.Forms.NumericUpDown numRBound;
  }
}